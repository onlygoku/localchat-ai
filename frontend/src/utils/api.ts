import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Attach JWT to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Auto-logout on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

// ── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (username: string, email: string, password: string) =>
    api.post('/auth/register', { username, email, password }),

  login: (username: string, password: string) => {
    const form = new URLSearchParams()
    form.append('username', username)
    form.append('password', password)
    return api.post('/auth/login', form, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
  },

  me: () => api.get('/auth/me'),
}

// ── Conversations ─────────────────────────────────────────────────────────────
export const chatApi = {
  listConversations: () => api.get('/chat/conversations'),
  createConversation: (title: string, model: string) =>
    api.post('/chat/conversations', { title, model }),
  deleteConversation: (id: number) => api.delete(`/chat/conversations/${id}`),
  renameConversation: (id: number, title: string) =>
    api.patch(`/chat/conversations/${id}/title`, { title }),
  getMessages: (convId: number) => api.get(`/chat/conversations/${convId}/messages`),
}

// ── Documents ─────────────────────────────────────────────────────────────────
export const docsApi = {
  list: () => api.get('/documents/'),
  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/documents/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  delete: (docId: string) => api.delete(`/documents/${docId}`),
}

// ── Models ────────────────────────────────────────────────────────────────────
export const modelsApi = {
  list: () => api.get('/models/'),
}

// ── Streaming chat ────────────────────────────────────────────────────────────
export function streamChat(
  convId: number,
  message: string,
  model: string,
  useRag: boolean,
  temperature: number,
  onToken: (t: string) => void,
  onSources: (s: any[]) => void,
  onDone: () => void,
  onError: (e: string) => void
): () => void {
  const token = localStorage.getItem('token')
  const baseUrl = import.meta.env.VITE_API_URL || '/api'
  const url = `${baseUrl}/chat/conversations/${convId}/chat`

  const controller = new AbortController()

  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, model, use_rag: useRag, temperature }),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) {
        onError(`HTTP ${res.status}`)
        return
      }
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buf = ''

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })

        const lines = buf.split('\n')
        buf = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const evt = JSON.parse(line.slice(6))
            if (evt.type === 'token') onToken(evt.content)
            else if (evt.type === 'sources') onSources(evt.sources)
            else if (evt.type === 'done') onDone()
            else if (evt.type === 'error') onError(evt.message)
          } catch {
            /* skip malformed line */
          }
        }
      }
    })
    .catch((err) => {
      if (err.name !== 'AbortError') onError(String(err))
    })

  return () => controller.abort()
}
