export interface User {
  id: number
  username: string
  email: string
}

export interface Conversation {
  id: number
  title: string
  model: string
  created_at: string
  updated_at: string
}

export interface Message {
  id: number
  role: 'user' | 'assistant' | 'system'
  content: string
  sources: Source[]
  created_at: string
  // UI-only fields
  streaming?: boolean
}

export interface Source {
  filename: string
  page?: number
}

export interface OllamaModel {
  name: string
  size: number
  modified_at: string
}

export interface Document {
  doc_id: string
  filename: string
  chunks?: number
}

export interface StreamEvent {
  type: 'token' | 'sources' | 'done' | 'error'
  content?: string
  sources?: Source[]
  message?: string
}
