/**
 * Redux Toolkit slice for the Log Interaction screen.
 * Manages: form fields, chat history, HCPs, samples, active interaction.
 */

import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import { api } from '../api'

const today = () => new Date().toISOString().slice(0, 10)
const nowTime = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const emptyForm = () => ({
  hcp_id: '',
  hcp_name: '',
  interaction_type: 'Meeting',
  date: today(),
  time: nowTime(),
  attendees: '',
  topics_discussed: '',
  materials_shared: '',
  samples_distributed: '',
  sentiment: 'Neutral',
  outcomes: '',
  follow_up_actions: '',
})

function formHcpName(state, hcpId) {
  const hcp = state.hcps.find((h) => h.id === hcpId)
  return hcp ? hcp.name : 'Unknown HCP'
}

// ─── Async thunks ────────────────────────────────────────────────────────────

export const fetchHcps = createAsyncThunk('crm/fetchHcps', async (q) => {
  return api.getHcps(q)
})

export const fetchSamples = createAsyncThunk('crm/fetchSamples', async () => {
  return api.getSamples()
})

export const fetchFollowups = createAsyncThunk('crm/fetchFollowups', async () => {
  return api.getFollowups()
})

export const fetchInteractions = createAsyncThunk('crm/fetchInteractions', async () => {
  return api.getInteractions(20)
})

export const saveInteraction = createAsyncThunk(
  'crm/saveInteraction',
  async (_, { getState, dispatch, rejectWithValue }) => {
    const { form, activeInteractionId } = getState().crm
    if (!form.hcp_id) {
      return rejectWithValue('Please select an HCP')
    }
    const body = {
      hcp_id: Number(form.hcp_id),
      interaction_type: form.interaction_type,
      date: form.date || null,
      time: form.time || null,
      attendees: form.attendees || null,
      topics_discussed: form.topics_discussed || null,
      materials_shared: form.materials_shared || null,
      samples_distributed: form.samples_distributed || null,
      sentiment: form.sentiment,
      outcomes: form.outcomes || null,
      follow_up_actions: form.follow_up_actions || null,
    }
    const saved = activeInteractionId
      ? await api.updateInteraction(activeInteractionId, body)
      : await api.createInteraction(body)
    // Refresh the saved-interactions list so it appears immediately
    dispatch(fetchInteractions())
    return saved
  }
)

export const sendChatMessage = createAsyncThunk(
  'crm/sendChatMessage',
  async (message, { getState, dispatch }) => {
    const { chatHistory, form, activeInteractionId } = getState().crm
    const history = chatHistory.map(({ role, content }) => ({ role, content }))
    const form_state = { ...form, interaction_id: activeInteractionId }
    const result = await api.chat({ message, history, form_state })
    if (result.interaction_id || result.form_updates) {
      dispatch(fetchInteractions())
    }
    return result
  }
)

// ─── Slice ───────────────────────────────────────────────────────────────────

const crmSlice = createSlice({
  name: 'crm',
  initialState: {
    form: emptyForm(),
    chatHistory: [
      {
        role: 'assistant',
        content:
          'Hi! Describe your HCP interaction and I will extract the details into the form on the left. You can also ask me to search HCPs, check sample inventory, or schedule follow-ups.',
      },
    ],
    hcps: [],
    samples: [],
    interactions: [],
    suggestedFollowups: [],
    activeInteractionId: null,
    status: 'idle', // idle | loading | saving | chatting | succeeded | failed
    error: null,
    saveMessage: null,
    voiceBusy: false,
  },
  reducers: {
    updateFormField(state, action) {
      const { field, value } = action.payload
      state.form[field] = value
      // Keep hcp_name in sync when selecting from dropdown
      if (field === 'hcp_id') {
        const hcp = state.hcps.find((h) => String(h.id) === String(value))
        state.form.hcp_name = hcp ? hcp.name : ''
        if (hcp && !state.form.attendees) {
          state.form.attendees = hcp.name
        }
      }
    },
    applyFormUpdates(state, action) {
      const updates = action.payload || {}
      const map = {
        hcp_id: 'hcp_id',
        hcp_name: 'hcp_name',
        interaction_type: 'interaction_type',
        date: 'date',
        time: 'time',
        attendees: 'attendees',
        topics_discussed: 'topics_discussed',
        materials_shared: 'materials_shared',
        samples_distributed: 'samples_distributed',
        sentiment: 'sentiment',
        outcomes: 'outcomes',
        follow_up_actions: 'follow_up_actions',
      }
      Object.entries(map).forEach(([src, dest]) => {
        if (updates[src] !== undefined && updates[src] !== null) {
          state.form[dest] = String(updates[src])
        }
      })
      if (updates.interaction_id) {
        state.activeInteractionId = updates.interaction_id
      }
      // Resolve hcp_id from name if needed
      if (updates.hcp_name && !updates.hcp_id) {
        const match = state.hcps.find((h) =>
          h.name.toLowerCase().includes(String(updates.hcp_name).toLowerCase())
        )
        if (match) {
          state.form.hcp_id = String(match.id)
          state.form.hcp_name = match.name
        }
      }
    },
    addSuggestedFollowups(state, action) {
      const items = (action.payload || []).filter(Boolean)
      const existing = new Set(state.suggestedFollowups)
      items.forEach((item) => {
        if (!existing.has(item)) state.suggestedFollowups.push(item)
      })
    },
    resetForm(state) {
      state.form = emptyForm()
      state.activeInteractionId = null
      state.saveMessage = null
      state.error = null
    },
    setVoiceBusy(state, action) {
      state.voiceBusy = action.payload
    },
    fillFromVoiceNote(state, action) {
      state.form.topics_discussed = action.payload
      state.voiceBusy = false
    },
    clearSaveMessage(state) {
      state.saveMessage = null
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchHcps.fulfilled, (state, action) => {
        state.hcps = action.payload
      })
      .addCase(fetchSamples.fulfilled, (state, action) => {
        state.samples = action.payload
      })
      .addCase(fetchFollowups.fulfilled, (state, action) => {
        const descriptions = (action.payload || []).map((f) => f.description)
        state.suggestedFollowups = [
          ...new Set([...state.suggestedFollowups, ...descriptions]),
        ]
      })
      .addCase(fetchInteractions.fulfilled, (state, action) => {
        state.interactions = action.payload || []
      })
      .addCase(saveInteraction.pending, (state) => {
        state.status = 'saving'
        state.error = null
        state.saveMessage = null
      })
      .addCase(saveInteraction.fulfilled, (state, action) => {
        state.status = 'succeeded'
        state.activeInteractionId = action.payload.id
        const hcp =
          state.hcps.find((h) => h.id === action.payload.hcp_id)?.name ||
          formHcpName(state, action.payload.hcp_id)
        state.saveMessage = `Saved — ${hcp} (${action.payload.interaction_type || 'Meeting'})`
        state.chatHistory.push({
          role: 'assistant',
          content: `Done. I saved your ${action.payload.interaction_type?.toLowerCase() || 'meeting'} with ${hcp}. You can see it in Recent Interactions below the form.`,
        })
      })
      .addCase(saveInteraction.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload || action.error.message
      })
      .addCase(sendChatMessage.pending, (state, action) => {
        state.status = 'chatting'
        state.chatHistory.push({ role: 'user', content: action.meta.arg })
      })
      .addCase(sendChatMessage.fulfilled, (state, action) => {
        state.status = 'succeeded'
        const data = action.payload
        state.chatHistory.push({ role: 'assistant', content: data.reply })
        if (data.form_updates) {
          crmSlice.caseReducers.applyFormUpdates(state, { payload: data.form_updates })
        }
        if (data.interaction_id) {
          state.activeInteractionId = data.interaction_id
        }
        if (data.suggested_followups?.length) {
          crmSlice.caseReducers.addSuggestedFollowups(state, {
            payload: data.suggested_followups,
          })
        }
      })
      .addCase(sendChatMessage.rejected, (state, action) => {
        state.status = 'failed'
        state.chatHistory.push({
          role: 'assistant',
          content: `Sorry, I hit an error: ${action.error.message}. Is the backend running on port 8000?`,
        })
      })
  },
})

export const {
  updateFormField,
  applyFormUpdates,
  addSuggestedFollowups,
  resetForm,
  setVoiceBusy,
  fillFromVoiceNote,
  clearSaveMessage,
} = crmSlice.actions

export default crmSlice.reducer
