/**
 * API client for the FastAPI backend.
 * Uses relative `/api` paths so Vite's proxy works in development.
 */

const BASE = import.meta.env.VITE_API_URL || ''

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })
  if (!res.ok) {
    const text = await res.text()
    let detail = text
    try {
      const parsed = JSON.parse(text)
      detail = parsed.detail ?? parsed
    } catch {
      /* ignore */
    }
    if (Array.isArray(detail)) {
      detail = detail.map((e) => e.msg || JSON.stringify(e)).join('; ')
    } else if (typeof detail === 'object') {
      detail = JSON.stringify(detail)
    }
    throw new Error(detail)
  }
  return res.json()
}

export const api = {
  getHcps: (q) => request(`/api/hcps${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getSamples: () => request('/api/samples'),
  getFollowups: () => request('/api/followups'),
  getInteractions: (limit = 20) => request(`/api/interactions?limit=${limit}`),
  createInteraction: (body) =>
    request('/api/interactions', { method: 'POST', body: JSON.stringify(body) }),
  updateInteraction: (id, body) =>
    request(`/api/interactions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  chat: (body) => request('/api/chat', { method: 'POST', body: JSON.stringify(body) }),
}
