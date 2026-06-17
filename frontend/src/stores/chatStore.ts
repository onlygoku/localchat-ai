import { create } from 'zustand'
import type { Conversation, Message, Source } from '../types'
import { chatApi, streamChat } from '../utils/api'

interface ChatState {
  conversations: Conversation[]
  activeConvId: number | null
  messages: Record<number, Message[]>
  isStreaming: boolean
  selectedModel: string
  useRag: boolean
  temperature: number

  // Actions
  loadConversations: () => Promise<void>
  createConversation: (model?: string) => Promise<Conversation>
  deleteConversation: (id: number) => Promise<void>
  renameConversation: (id: number, title: string) => Promise<void>
  selectConversation: (id: number) => Promise<void>
  setModel: (model: string) => void
  setUseRag: (v: boolean) => void
  setTemperature: (v: number) => void
  sendMessage: (content: string) => Promise<void>
}

let cancelStream: (() => void) | null = null

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  activeConvId: null,
  messages: {},
  isStreaming: false,
  selectedModel: 'llama3',
  useRag: true,
  temperature: 0.7,

  loadConversations: async () => {
    const res = await chatApi.listConversations()
    set({ conversations: res.data })
  },

  createConversation: async (model) => {
    const m = model || get().selectedModel
    const res = await chatApi.createConversation('New conversation', m)
    const conv: Conversation = res.data
    set((s) => ({ conversations: [conv, ...s.conversations] }))
    await get().selectConversation(conv.id)
    return conv
  },

  deleteConversation: async (id) => {
    await chatApi.deleteConversation(id)
    set((s) => {
      const convs = s.conversations.filter((c) => c.id !== id)
      const msgs = { ...s.messages }
      delete msgs[id]
      return {
        conversations: convs,
        activeConvId: s.activeConvId === id ? (convs[0]?.id ?? null) : s.activeConvId,
        messages: msgs,
      }
    })
  },

  renameConversation: async (id, title) => {
    await chatApi.renameConversation(id, title)
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
    }))
  },

  selectConversation: async (id) => {
    set({ activeConvId: id })
    if (!get().messages[id]) {
      const res = await chatApi.getMessages(id)
      set((s) => ({ messages: { ...s.messages, [id]: res.data } }))
    }
  },

  setModel: (model) => set({ selectedModel: model }),
  setUseRag: (v) => set({ useRag: v }),
  setTemperature: (v) => set({ temperature: v }),

  sendMessage: async (content) => {
    const { activeConvId, selectedModel, useRag, temperature } = get()
    if (!activeConvId || !content.trim()) return

    // Append user message optimistically
    const userMsg: Message = {
      id: Date.now(),
      role: 'user',
      content,
      sources: [],
      created_at: new Date().toISOString(),
    }
    const assistantMsg: Message = {
      id: Date.now() + 1,
      role: 'assistant',
      content: '',
      sources: [],
      created_at: new Date().toISOString(),
      streaming: true,
    }

    set((s) => ({
      isStreaming: true,
      messages: {
        ...s.messages,
        [activeConvId]: [...(s.messages[activeConvId] ?? []), userMsg, assistantMsg],
      },
    }))

    const updateAssistant = (patch: Partial<Message>) =>
      set((s) => ({
        messages: {
          ...s.messages,
          [activeConvId]: s.messages[activeConvId].map((m) =>
            m.id === assistantMsg.id ? { ...m, ...patch } : m
          ),
        },
      }))

    cancelStream = streamChat(
      activeConvId,
      content,
      selectedModel,
      useRag,
      temperature,
      // onToken
      (token) => {
        set((s) => ({
          messages: {
            ...s.messages,
            [activeConvId]: s.messages[activeConvId].map((m) =>
              m.id === assistantMsg.id ? { ...m, content: m.content + token } : m
            ),
          },
        }))
      },
      // onSources
      (sources: Source[]) => updateAssistant({ sources }),
      // onDone
      () => {
        updateAssistant({ streaming: false })
        set({ isStreaming: false })
        // Refresh conversation list to pick up new title
        get().loadConversations()
      },
      // onError
      (err) => {
        updateAssistant({ content: `⚠️ Error: ${err}`, streaming: false })
        set({ isStreaming: false })
      }
    )
  },
}))
